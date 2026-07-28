# TODO

Open work first; shipped work is recorded at the bottom, trimmed to the bits
that are still load-bearing.

## Open

### Google Cloud Console — Google sign-in (no code)

- [ ] On the OAuth client, add **Authorized JavaScript origins**:
      `http://localhost:3000`, `https://www.gesauenr.com`, `https://gesauenr.com`,
      and the preview frontend origin
      `https://einsnode-frontend-o3-586789243327.europe-west1.run.app`.
      No redirect URI is needed for the ID-token flow.
- [ ] If the consent screen is still in **Testing**, only listed test users can
      sign in.

### Brevo — transactional mail (no code)

- [ ] Authenticate the `gesauenr.com` domain (Settings → Senders & Domains →
      Domains, which adds the DKIM/SPF/DMARC records). Without it, staff
      invites and password resets may land in spam. Confirm the sender
      `no-reply@gesauenr.com` is listed.

### Editor AI agent harness

The loop is live: a two-tier setup where quick actions stay single-shot and a
deep tier runs a real tool loop (`stopWhen: stepCountIs(6)`).

- [x] **Google Search grounding** — Vertex's provider-executed `google_search`.
- [x] **App-data tools** — `frontend/lib/ai-tools.ts`: upcoming events, recent
      announcements, current executives, dues and bills. Each calls the backend
      with the caller's cookie so its guards still decide visibility, and only
      already-`@Public` endpoints are wired.
- [ ] **Progress feedback** — a deep action is 5–10 silent seconds. The stream
      already carries `tool-input-*` / `tool-output-available` parts; the editor
      ignores them. Best felt improvement per hour.
- [ ] **Citations** — flip `sendSources: true` and render the grounding sources,
      so claims are checkable rather than trusted.
- [ ] **Write tools** (create an event, publish an announcement). AI SDK v7 has
      `ToolApprovalConfiguration`; tools already act as the caller, so `@Can`
      still governs them. Do not ship one before the approval UI exists.
- [ ] ~~Document-level restructure tools~~ — deliberately skipped: carries the
      whole Plate insertion-contract cost for marginal value on bulletins.
- [x] Skip Vertex Agent Engine / ADK / Claude Agent SDK — the AI SDK's own
      primitives were enough.

**Gotcha — the deep tier must run a Gemini 3.x model.** On 2.5 the function
tools are silently dropped when the built-in search tool is attached: no error,
the model just answers without them and invents content. `aiDeepModel()` pins
this and ignores `AI_MODEL`; `AI_MODEL_DEEP` overrides.

## Shipped

### Same-origin `/api` proxy (2026-07-28)

The browser now calls the relative `/api` on its own origin, which
`next.config` rewrites to the backend, instead of calling `api.gesauenr.com`
directly. The `access_token` cookie carries no Domain attribute, so it was
host-only to `api.` and the `/api/ai/*` route handlers on `www` never received
it — the AI session gate would have 401'd every request in production.

Two traps worth remembering:

- `rewrites()` is resolved during `next build` and baked into the routes
  manifest, so the destination **must** be a Docker build arg. A runtime-only
  env var leaves the localhost dev default in place and every proxied call
  fails with `ECONNREFUSED 127.0.0.1:3001`. It is passed at runtime too, for
  server code that reads it per request (`public-api.ts`, `ai-auth.ts`).
- Local dev cannot catch this: the dev server re-evaluates the config per
  request, and on localhost the frontend and backend share a host anyway.
  Validate topology changes on the o3 preview.

Browser traffic is first-party now, so the backend's `COOKIE_SAMESITE=lax` is
genuine CSRF protection rather than a formality.

### Editor AI hardening (2026-07-28)

Session gate on `/api/ai/*` requiring the same `blog.manage` permission the
blog write routes carry — they were previously reachable anonymously. Provider
errors are surfaced instead of the SDK's masked "An error occurred.". Six
editor defects fixed (phantom "Unsaved" from selection-only changes, editor
remount on first save, stale-draft handling, in-flight save state, AI preview
marks reaching the database).

### Google OAuth2 sign-in

GIS ID-token flow: `/login` posts the signed token to `@Public()
POST /auth/google`, the backend verifies it and sets the normal `access_token`
cookie. Matching is by stored `User.googleId`, linked on first sign-in via
verified email. No account → `signup_required` → `/register` pre-filled, which
keeps every anti-takeover check. Reuses the existing Drive OAuth client
(`_GOOGLE_SIGNIN_CLIENT_ID`, kept as a separate substitution so a dedicated
client can be swapped in).

### Staff invite emails (MailService / Brevo)

`POST /users` without a password emails a 7-day set-password invite instead of
returning a generated one. Consuming any reset link sets `User.emailVerifiedAt`,
and Google sign-in only auto-links staff accounts once that is set — so a
typo'd email at Add Staff cannot hand a staff session to a stranger.
Unconfigured mail is a logged no-op. Note the Cloud Run deploy env string uses
`^~^` as its delimiter: `@` broke once `MAIL_FROM` contained an address.

### Gallery rework, public-site backend gaps, DB state

Per-collection Google sources (Drive live folders, Photos one-time import),
device uploads straight to GCS, 640px AVIF thumbnails. Every public page is
live-wired — homepage, announcements, events, blog, opportunities, gallery,
executives, patron's message — with `lib/mock-content` intentionally **kept**
as the fallback when the backend is unreachable or a table is empty.

All environments carry all migrations. On 2026-07-16 the local DB was copied to
the o3-preview Neon DB and then onto prod (test data, user-approved), so the
per-item "deploy out-of-band" reminders are satisfied; verified again on
2026-07-28 that no migration exists on a branch but not in prod.
