# EinsNode Frontend Portal Client 💻

This is the Next.js client web portal for **EinsNode**. It provides a fully responsive UI utilizing Tailwind CSS v4, role-based page flow, global authentication contexts, and dynamic PDF receipt viewing & verification.

---

## 🚀 Features

- **Next.js 16 App Router:** Structured with modern page routing, layouts, and hooks.
- **Tailwind CSS v4 Styling:** Modern styling system leveraging Tailwind CSS v4 features.
- **Secure Authentication Flow:** Interacts with the backend via secure cookies. State management tracks roles (`SUPER_ADMIN`, `ADMIN`, `MEMBER`, `PATRON`) to control client features.
- **Global Context state (`useAuth`):** Keeps track of session state, loading indicators, and handles session validation by pinging the backend's `/auth/me` endpoint.
- **Toast Notifications:** Standardized messaging and feedback loops handled globally with `sonner`.

---

## 🛠️ Tech Stack & Main Dependencies

- **Framework:** [Next.js v16](https://nextjs.org/) (App Router)
- **Library:** [React v19](https://react.dev/)
- **Styling Engine:** Tailwind CSS v4 with `@tailwindcss/postcss`
- **Alert Messages:** `sonner`
- **Utilities:** `jwt-decode` for client side JWT mapping

---

## 📂 Frontend File Structure

```
apps/web/
├── app/
│   ├── admin/              # Administrator dashboards & controls
│   ├── dashboard/          # Common user/admin landing layouts
│   ├── forgot-password/    # Password recovery request page
│   ├── hooks/              # Custom hooks
│   ├── login/              # Sign-in portal page
│   ├── member/             # Individual member views & profiles
│   ├── payment/            # Payment list & receipt download pages
│   ├── register/           # Signup page
│   ├── reset-password/     # Password reset page
│   ├── globals.css         # Main stylesheet with Tailwind directives
│   └── layout.tsx          # Root Layout wrapping AuthProvider & Toaster
├── components/             # Reusable UI React Components
│   ├── Header.tsx          # Header component
│   ├── Footer.tsx          # Footer component
│   ├── Navbar.tsx          # Navigation sidebar / list
├── context/
│   └── AuthContext.tsx     # Session management and auth status
└── utils/                  # Helper functions
```

---

## 🔐 Session Management & `AuthContext`

Authentication is established via secure, HTTP-only cookie headers exchanged with the backend. 

### `AuthContext` Workings:
- **Ping Check:** On initial mounting, `AuthProvider` makes an API query to `/auth/me` (passing `credentials: 'include'` to exchange cookies).
- **Fallback Mapping:** If the session is verified, it stores the User payload in state. It maps legacy JWT payloads (mapping `sub` to `id` safely).
- **Logout:** Pings the backend's POST `/auth/logout` endpoint (destroying the cookie) and pushes the client router to `/login`.

### Access:
Any component or page can consume authentication states by importing:
```tsx
import { useAuth } from '@/context/AuthContext';

const { user, logout, isAuthenticated, isLoading } = useAuth();
```

---

## ⚙️ Configuration & Environment Variables

Make sure to create `apps/web/.env.local` containing:
```env
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001/api
```

---

## 🏃 Run Local Development

From the frontend directory:
```bash
# Install dependencies (if not done at workspace root)
pnpm install

# Start development client
pnpm dev

# Build production assets
pnpm build

# Start production server
pnpm start
```

editing sekfo vercel
