---
name: verify
description: How to launch and drive this app to verify a change end-to-end (backend API surface).
---

# Verifying EinsNode changes at runtime

## Backend (NestJS API)

Build output lands in `apps/server/dist/src/main.js` (not `dist/main.js`).

```bash
pnpm build:backend                      # from repo root
cp <main-checkout>/backend/.env apps/server/.env   # worktrees have no .env; dev DB + test Paystack key
cd backend && PORT=3002 node dist/src/main.js  # spare port; the user's dev server owns :3001
```

- Global prefix is `/api`. Readiness probe: `GET /api/auth/me` returns 401 once up.
- Demo admin login (from README): `admin@einsnode.com` / `Admin123!` via
  `POST /api/auth/login`. Auth is an httpOnly cookie — use `curl -c/-b cookies.txt`;
  there is no Bearer support.
- Seeded test member identifier: `TESTMEM01`.
- `PAYSTACK_SECRET_KEY` in the dev .env is a **test** key, so
  `POST /api/payments/initialize` is safe to call for real; confirm what reached
  Paystack with `GET https://api.paystack.co/transaction/verify/:reference`
  (response includes `subaccount`, `amount`, `metadata`). Never print the key.
- Dev DB is NOT migration-tracked (`db push`-managed): `prisma migrate deploy`
  replays from zero and fails. Apply new DDL with
  `prisma db execute --file <migration.sql>` instead.
- Clean up records you created (bills: `DELETE /api/dues-config/:year/:itemName`).

## Frontend

Background jobs have no browser extension; verify UI changes via the API
surface plus compiled output. `pnpm build` (root) type-checks both packages.
