# EinsNode Frontend Portal Client 💻

This is the Next.js client web portal for **EinsNode**. It provides a fully responsive UI utilizing Tailwind CSS v4, role-based page flow, global authentication contexts, real-time WebSocket dashboard syncs, and dynamic PDF receipt viewing & verification.

---

## 🚀 Features

- **Next.js 16 App Router:** Structured with modern page routing, layouts, and hooks.
- **Tailwind CSS v4 Styling:** Modern styling system leveraging Tailwind CSS v4 features.
- **Secure Authentication Flow:** Interacts with the backend via secure cookies. State management tracks roles (`SUPER_ADMIN`, `ADMIN`, `MEMBER`, `PATRON`) to control client features.
- **Global Context state (`useAuth`):** Keeps track of session state, loading indicators, and handles session validation by pinging the backend's `/auth/me` endpoint.
- **Real-Time Data Refreshing:** Embeds a `GlobalSocketListener` component that catches events like `global_dashboard_updated` via WebSockets, automatically refreshing Next.js Server Components with `router.refresh()` without hard-reloading the page.
- **Toast Notifications:** Standardized messaging and feedback loops handled globally with `sonner`.

---

## 🛠️ Tech Stack & Main Dependencies

- **Framework:** [Next.js v16](https://nextjs.org/) (App Router)
- **Library:** [React v19](https://react.dev/)
- **Styling Engine:** Tailwind CSS v4 with `@tailwindcss/postcss`
- **Real-Time Client:** `socket.io-client`
- **Alert Messages:** `sonner`
- **Utilities:** `jwt-decode` for client side JWT mapping

---

## 📂 Frontend File Structure

```
frontend/
├── app/
│   ├── admin/              # Administrator dashboards & controls
│   ├── dashboard/          # Common user/admin landing layouts
│   ├── forgot-password/    # Password recovery request page
│   ├── hooks/              # Custom hooks (e.g. useDashboardSocket)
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
│   └── GlobalSocketListener.tsx # Real-time global socket listener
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

## 📡 Real-Time Synchronizers

The portal utilizes WebSockets to keep UI widgets up to date when administrative events or payments occur.

### Custom Hook: `useDashboardSocket`
The `useDashboardSocket` hook opens a connection to the `/dashboard` socket namespace and listens to target broadcast events:
```tsx
useDashboardSocket(eventName, onUpdateCallback);
```

### Server Components Refresher: `GlobalSocketListener`
The `GlobalSocketListener` is embedded directly into the root `RootLayout`. It listens for `global_dashboard_updated` from the backend and calls:
```tsx
router.refresh();
```
This tells Next.js to fetch the latest state for Server Components on the current route, providing instant UI changes without hard-refreshing or wiping client state.

---

## ⚙️ Configuration & Environment Variables

Make sure to create `frontend/.env.local` containing:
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
